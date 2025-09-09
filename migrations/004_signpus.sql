-- migrations/004_signpus.sql
ALTER TABLE signups RENAME COLUMN ip  TO referrer;
ALTER TABLE signups RENAME COLUMN ts  TO created_at;
ALTER TABLE signups RENAME COLUMN url TO signup_url;
