-- Prevent Supabase anonymous-auth sessions from accessing user financial data.
-- Existing owner checks remain in place; shared categories remain readable by
-- signed-in, non-anonymous users.
DO $$
DECLARE
  item record;
  owner_expr text;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('accounts','accounts'),
      ('assets','assets'),
      ('categories','categories'),
      ('goals','goals'),
      ('imports','imports'),
      ('investments','investments'),
      ('liabilities','liabilities'),
      ('transactions','transactions'),
      ('wealth_snapshots','wealth snapshots')
    ) AS policies(table_name, policy_prefix)
  LOOP
    IF item.table_name = 'categories' THEN
      owner_expr := '((auth.uid() = user_id) OR user_id IS NULL)';
    ELSE
      owner_expr := '(auth.uid() = user_id)';
    END IF;
    EXECUTE format(
      'ALTER POLICY %I ON public.%I USING (%s AND ((auth.jwt()->>''is_anonymous'') IS DISTINCT FROM ''true''))',
      item.policy_prefix || ' owner read', item.table_name, owner_expr
    );
    EXECUTE format(
      'ALTER POLICY %I ON public.%I WITH CHECK ((auth.uid() = user_id) AND ((auth.jwt()->>''is_anonymous'') IS DISTINCT FROM ''true''))',
      item.policy_prefix || ' owner insert', item.table_name
    );
    EXECUTE format(
      'ALTER POLICY %I ON public.%I USING ((auth.uid() = user_id) AND ((auth.jwt()->>''is_anonymous'') IS DISTINCT FROM ''true'')) WITH CHECK ((auth.uid() = user_id) AND ((auth.jwt()->>''is_anonymous'') IS DISTINCT FROM ''true''))',
      item.policy_prefix || ' owner update', item.table_name
    );
    EXECUTE format(
      'ALTER POLICY %I ON public.%I USING ((auth.uid() = user_id) AND ((auth.jwt()->>''is_anonymous'') IS DISTINCT FROM ''true''))',
      item.policy_prefix || ' owner delete', item.table_name
    );
  END LOOP;
END $$;
