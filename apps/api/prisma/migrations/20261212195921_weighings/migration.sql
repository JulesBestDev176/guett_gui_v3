-- CreateTable
CREATE TABLE "weighings" (
    "id" UUID NOT NULL,
    "farm_id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "sample_size" INTEGER NOT NULL,
    "total_grams" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "weighings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "weighings_farm_id_lot_id_idx" ON "weighings"("farm_id", "lot_id");

-- AddForeignKey
ALTER TABLE "weighings" ADD CONSTRAINT "weighings_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weighings" ADD CONSTRAINT "weighings_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "rearing_lots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
