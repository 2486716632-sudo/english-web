-- Execute inside a transaction after backing up Coach journals.
-- Dependent objects block removal. Existing learning tables are untouched.
DROP TABLE "CoachJournal" RESTRICT;
