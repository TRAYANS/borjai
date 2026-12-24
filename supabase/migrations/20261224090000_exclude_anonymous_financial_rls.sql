-- Prevent Supabase anonymous-auth sessions from accessing user financial data.
-- Existing owner checks remain in place; shared categories remain readable by
-- signed-in, non-anonymous users.
DO $$
DECLARE
  table_name text;
  owner_expr text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['accounts','assets','categories','goals','imports','investments','liabilities','transactions','wealth_snapshots']
  LOOP
    IF table_name = 'categories' THEN
      owner_expr := '((auth.uid() = user_id) OR user_id IS NULL)';
    ELSE
      owner_expr := '(auth.uid() = user_id)';
    END IF;

    EXECUTE format(
      'ALTER POLICY %I ON public.%I USING (%s AND ((auth.jwt()->>''is_anonymous'') IS DISTINCT FROM ''true''))',
      table_name || ' owner read', table_name, owner_expr
    );
    EXECUTE format(
      'ALTER POLICY %I ON public.%I WITH CHECK ((auth.uid() = user_id) AND ((auth.jwt()->>''is_anonymous'') IS DISTINCT FROM ''true''))',
      table_name || ' owner insert', table_name
    );
    EXECUTE format(
      'ALTER POLICY %I ON public.%I USING ((auth.uid() = user_id) AND ((auth.jwt()->>''is_anonymous'') IS DISTINCT FROM ''true'')) WITH CHECK ((auth.uid() = user_id) AND ((auth.jwt()->>''is_anonymous'') IS DISTINCT FROM ''true''))',
      table_name || ' owner update', table_name
    );
    EXECUTE format(
      'ALTER POLICY %I ON public.%I USING ((auth.uid() = user_id) AND ((auth.jwt()->>''is_anonymous'') IS DISTINCT FROM ''true''))',
      table_name || ' owner delete', table_name
    );
  END LOOP;
END $$;
