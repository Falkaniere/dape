-- 0008: a proposal made from a chat message blocked the deletion of that message (foreign key), and with it the whole daily purge.
-- The link is cleared before the message goes. The proposal stays: it can be the source of a recorded transaction.
-- Same signature: the owner (app_privileged) and the grants of 0003 are kept.
create or replace function app.purge_expired() returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  v_messages bigint;
  v_proposals bigint;
  v_idempotency bigint;
  v_usage bigint;
begin
  update app.proposals p set message_id = null
    from app.messages m
    where m.user_id = p.user_id and m.id = p.message_id and m.created_at < now() - interval '90 days';
  delete from app.messages where created_at < now() - interval '90 days';
  get diagnostics v_messages = row_count;
  update app.proposals set status = 'expired' where status = 'pending' and expires_at < now();
  get diagnostics v_proposals = row_count;
  delete from app.idempotency_keys where created_at < now() - interval '30 days';
  get diagnostics v_idempotency = row_count;
  delete from app.ai_usage where created_at < now() - interval '12 months';
  get diagnostics v_usage = row_count;
  return jsonb_build_object('messages', v_messages, 'proposals', v_proposals, 'idempotency_keys', v_idempotency, 'ai_usage', v_usage);
end
$$;
