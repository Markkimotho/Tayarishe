-- Only in-progress requests. A committed session carries its own replay fingerprint.
CREATE TABLE app.coach_starts (
    workspace TEXT NOT NULL,
    id TEXT NOT NULL,
    token TEXT NOT NULL,
    expires DOUBLE PRECISION NOT NULL,
    PRIMARY KEY (workspace, id)
);
