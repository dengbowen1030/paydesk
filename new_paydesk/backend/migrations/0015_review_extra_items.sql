-- Each proof keeps its signed extra amount and a separate ordered list of
-- named extras. Old reviews have no items, so their existing totals stand.
ALTER TABLE review_shop_amounts ADD COLUMN start_extra_items_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE review_shop_amounts ADD COLUMN end_extra_items_json TEXT NOT NULL DEFAULT '[]';
