/** Contained, parameterized student-only SELECT. No driver, grants or RPC.
 * A future qualified read-only channel must execute this single statement in
 * full, without pagination/truncation, and confirm its completion. Identity is
 * supplied only after the request-local current-account boundary verifies Auth.
 * One statement snapshot binds eligibility, membership and the entire offer set.
 */
export const STUDENT_CATALOG_SQL = `SELECT pg_catalog.jsonb_build_object(
  'actorUserId', input.actor_id,
  'account', CASE WHEN a.user_id IS NULL THEN NULL ELSE pg_catalog.jsonb_build_object(
    'userId', a.user_id, 'role', a.role, 'status', a.status) END,
  'membership', CASE WHEN m.user_id IS NULL THEN NULL ELSE pg_catalog.jsonb_build_object('userId', m.user_id) END,
  'offers', COALESCE((
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', o.id, 'title', o.title, 'subtitle', o.subtitle, 'description', o.description,
      'partnerName', p.name, 'partnerAvailable', p.available,
      'status', public.offer_effective_status(o), 'publishedAt', o.published_at,
      'enabled', o.enabled, 'deletedAt', o.deleted_at
    ) ORDER BY o.id)
    FROM public.offers o JOIN public.partners p ON p.id = o.partner_id
    WHERE a.role = 'student' AND a.status = 'active' AND m.user_id IS NULL
      AND p.available IS TRUE AND o.deleted_at IS NULL AND o.enabled IS TRUE
      AND o.published_at IS NOT NULL AND public.offer_effective_status(o) = 'active'
  ), '[]'::pg_catalog.jsonb)
) AS result
FROM (SELECT $1::pg_catalog.uuid AS actor_id) input
LEFT JOIN public.accounts a ON a.user_id = input.actor_id
LEFT JOIN public.cms_admins m ON m.user_id = input.actor_id
WHERE cms_private.account_cycle_is_consistent(input.actor_id)`;
