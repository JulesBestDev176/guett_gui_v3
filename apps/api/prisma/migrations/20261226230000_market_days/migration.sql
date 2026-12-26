-- CreateTable
CREATE TABLE "market_days" (
    "day" DATE NOT NULL,
    "category_code" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "contacts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "market_days_pkey" PRIMARY KEY ("day","category_code")
);

-- AddForeignKey
ALTER TABLE "market_days" ADD CONSTRAINT "market_days_category_code_fkey" FOREIGN KEY ("category_code") REFERENCES "market_categories"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
