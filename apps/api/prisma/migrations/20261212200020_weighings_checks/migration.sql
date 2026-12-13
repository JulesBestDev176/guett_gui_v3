ALTER TABLE "weighings" ADD CONSTRAINT "weighings_qty_ck" CHECK ("sample_size" > 0 AND "total_grams" >= 0);
