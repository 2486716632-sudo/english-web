BEGIN;

CREATE TABLE "CoachJournal" (
    "owner" TEXT PRIMARY KEY,
    "revision" TEXT NOT NULL,
    "rows" JSONB NOT NULL,
    "choices" JSONB NOT NULL,
    CONSTRAINT "CoachJournal_rows_array" CHECK (jsonb_typeof("rows") = 'array'),
    CONSTRAINT "CoachJournal_choices_array" CHECK (jsonb_typeof("choices") = 'array')
);

COMMIT;
