-- Allow an owner to opt in to listing their home on the public stats page.
ALTER TABLE owners ADD COLUMN public INTEGER NOT NULL DEFAULT 0 CHECK (public IN (0, 1));
