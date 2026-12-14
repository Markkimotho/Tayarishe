-- Match the workspace-first index convention. The value remains a one-way
-- digest so the marker survives erasure without retaining a login identifier.
ALTER TABLE app.account_closures RENAME COLUMN account_key TO workspace;
