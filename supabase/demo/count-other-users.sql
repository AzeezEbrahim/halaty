-- How many accounts are there besides the demo one? Used by `pnpm demo:cloud`.
SELECT count(*) FROM auth.users WHERE email IS DISTINCT FROM :'demo';
