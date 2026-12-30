-- 0007: a purchase can go to another statement of its card when the closing or due day was registered wrong.
-- Additive: no row is rewritten. The amount, the number and the purchase of an installment stay immutable.
create policy installments_update on app.installments for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant update (statement_id, reference_month) on app.installments to authenticated;
