-- Retained closure marker for retry and revocation. No provider subject or email.
CREATE TABLE app.account_closures (
    account_key TEXT PRIMARY KEY,
    stage INTEGER NOT NULL CHECK (stage BETWEEN 1 AND 4)
);
