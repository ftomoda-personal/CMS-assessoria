/** Contained, parameterized student-only SELECT. No driver, grants or RPC.
 * A future qualified read-only channel must execute this single statement in
 * full, without pagination/truncation, and confirm its completion. Identity is
 * supplied only after the request-local current-account boundary verifies Auth.
 * One statement snapshot binds eligibility, membership and the entire offer set.
 */
export const STUDENT_CATALOG_SQL = `SELECT pg_catalog.jsonb_build_object(
  'actorUserId', input.actor_id,
  'admission', pg_catalog.jsonb_build_object('subjectId',input.actor_id,'sessionId',input.session_id,'cycleId',a.cycle_id,'generation',s.generation::text,'epoch',s.epoch::text),
  'account', CASE WHEN a.cycle_id IS NULL THEN NULL ELSE pg_catalog.jsonb_build_object(
    'userId', l.subject_id, 'role', a.role, 'status', a.status) END,
  'membership', CASE WHEN m.subject_id IS NULL THEN NULL ELSE pg_catalog.jsonb_build_object('userId', m.subject_id) END,
  'offers', COALESCE((
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', o.id, 'title', o.title, 'subtitle', o.subtitle, 'description', o.description,
      'partnerName', p.name, 'partnerAvailable', p.available, 'partnerLogoPath', p.logo_path,
      'hasCoupon', o.has_coupon, 'coupon', o.coupon,
      'destinationUrl', o.destination_url, 'partnerWebsite', p.website,
      'status', public.offer_effective_status(o), 'publishedAt', o.published_at,
      'enabled', o.enabled, 'deletedAt', o.deleted_at
    ) ORDER BY o.id)
    FROM public.offers o JOIN public.partners p ON p.id = o.partner_id
    WHERE a.role = 'student' AND a.status = 'active' AND m.subject_id IS NULL
      AND p.available IS TRUE AND o.deleted_at IS NULL AND o.enabled IS TRUE
      AND o.published_at IS NOT NULL AND public.offer_effective_status(o) = 'active'
  ), '[]'::pg_catalog.jsonb)
) AS result
FROM (SELECT $1::pg_catalog.uuid AS actor_id,$2::pg_catalog.uuid AS session_id) input
JOIN cms_private.cycle_auth_links l ON l.subject_id=input.actor_id AND l.is_current
JOIN cms_private.cycle_accounts a ON a.cycle_id=l.cycle_id
JOIN cms_private.cycle_access_state s ON s.cycle_id=a.cycle_id
LEFT JOIN cms_private.cycle_memberships m ON m.cycle_id=a.cycle_id AND m.subject_id=l.subject_id AND m.is_active
WHERE cms_private.cycle_session_admitted(input.actor_id,input.session_id) AND a.cycle_id=$3::pg_catalog.uuid AND s.generation=$4::pg_catalog.int8 AND s.epoch=$5::pg_catalog.int8`;
