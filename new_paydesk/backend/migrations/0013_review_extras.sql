-- Keep old breakdowns and totals unchanged. A NULL extra contributes zero.
ALTER TABLE review_shop_amounts ADD COLUMN start_extra_cents INTEGER;
ALTER TABLE review_shop_amounts ADD COLUMN end_extra_cents INTEGER;
