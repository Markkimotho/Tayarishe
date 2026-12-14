"""Account deletion for signed-in learners."""
import logging

from fastapi import APIRouter, HTTPException, Response

from app import closures, logto, purge
from app.closures import Stage
from app.billing_client import BillingUnavailable
from app.config import get_base_settings
from app.workspace import account_subject, workspace_id

router = APIRouter(prefix='/api/account', tags=['Account'])
logger = logging.getLogger(__name__)


@router.get('/closure')
def closure_status():
    if get_base_settings().auth_mode != 'oidc' or not account_subject.get():
        raise HTTPException(403, 'Account closure is only available to signed-in learners.')
    stage = closures.status(workspace_id.get())
    return {'stage': stage.name.lower(), 'retry': stage not in (Stage.ACTIVE, Stage.CLOSED)}


@router.delete('', status_code=204)
def delete_account():
    """Close billing, remove every stored study item, then remove the sign-in. Safe to repeat.

    Order matters: billing is closed first so nothing new can be charged while data is removed
    (if billing is down the pending marker blocks further use until a retry); the sign-in goes last so a
    failure there leaves a clean, empty account that can simply retry.
    """
    settings = get_base_settings()
    if settings.auth_mode != 'oidc':
        raise HTTPException(403, 'Account deletion is only available to signed-in learners.')
    subject = account_subject.get()
    workspace = workspace_id.get()
    if not logto.valid_subject(subject) or workspace == 'local' or not purge.SAFE.fullmatch(workspace):
        raise HTTPException(503, 'Sign-in removal is unavailable. Nothing was deleted. Contact support.')
    stage = closures.status(workspace)
    if stage == Stage.CLOSED:
        return Response(status_code=204)
    if not logto.configured():
        detail = 'Nothing was deleted.' if stage == Stage.ACTIVE else 'Deletion is still pending.'
        raise HTTPException(503, f'Sign-in removal is unavailable. {detail} Contact support or try again later.')
    stage = closures.status(workspace, Stage.BILLING)
    if settings.billing_enabled and stage == Stage.BILLING:
        from app import metered
        try:
            metered.get_client().close_account(workspace)
        except BillingUnavailable:
            raise HTTPException(503, 'Account closure is pending billing confirmation. Retry deletion.') from None
    closures.status(workspace, Stage.DATA)
    # A repeat purge also removes any late results from a request already in flight.
    try:
        purge.purge_workspace(workspace)
    except purge.PurgeIncomplete as exc:
        logger.error('Account purge incomplete', extra={'stores': exc.failed})
        raise HTTPException(500, 'Some of your data could not be removed yet. Please retry.') from None
    closures.status(workspace, Stage.IDENTITY)
    try:
        logto.delete_user(subject)
    except logto.LogtoError:
        raise HTTPException(502, 'Your data was removed but your sign-in could not be deleted yet. Please retry.') from None
    closures.status(workspace, Stage.CLOSED)
    return Response(status_code=204)
