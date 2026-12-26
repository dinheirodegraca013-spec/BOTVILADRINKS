-- Opcional. Execute no Supabase após configurar os segredos no Vault.
-- Crie os segredos vault "vila_worker_url" (URL HTTPS completa /api/worker)
-- e "vila_cron_secret" (mesmo valor de CRON_SECRET na Vercel).
-- Requer extensões pg_cron e pg_net habilitadas no projeto.
select cron.schedule('vila-worker', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='vila_worker_url' limit 1),
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name='vila_cron_secret' limit 1)),
    body := '{}'::jsonb
  );
$job$);
