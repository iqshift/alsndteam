-- Allow one advertising banner to target one or more governorates.
-- Existing banners keep using banners.governorate_id for backward compatibility.
CREATE TABLE "banner_governorates" (
    "banner_id" TEXT NOT NULL,
    "governorate_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "banner_governorates_pkey" PRIMARY KEY ("banner_id", "governorate_id")
);

CREATE INDEX "banner_governorates_governorate_id_idx" ON "banner_governorates"("governorate_id");

ALTER TABLE "banner_governorates"
ADD CONSTRAINT "banner_governorates_banner_id_fkey"
FOREIGN KEY ("banner_id") REFERENCES "banners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "banner_governorates"
ADD CONSTRAINT "banner_governorates_governorate_id_fkey"
FOREIGN KEY ("governorate_id") REFERENCES "governorates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
