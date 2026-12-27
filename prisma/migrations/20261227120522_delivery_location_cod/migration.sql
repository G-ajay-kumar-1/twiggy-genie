-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH_ON_DELIVERY');

-- AlterTable
ALTER TABLE "Address"
    ADD COLUMN "latitude" DOUBLE PRECISION,
    ADD COLUMN "longitude" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Order"
    ADD COLUMN "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH_ON_DELIVERY',
    ADD COLUMN "deliveryLatitude" DOUBLE PRECISION,
    ADD COLUMN "deliveryLongitude" DOUBLE PRECISION;
