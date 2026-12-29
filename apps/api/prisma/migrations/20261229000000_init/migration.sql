CREATE TYPE "Role" AS ENUM ('OWNER', 'SUPERVISOR', 'WORKER');
CREATE TYPE "OrderStatus" AS ENUM ('OPEN', 'COMPLETED', 'CANCELLED');

CREATE TABLE "stages" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "dailyCapacity" INTEGER NOT NULL,
    CONSTRAINT "stages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "staffCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "stageId" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "buyer" TEXT NOT NULL,
    "style" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "dueDate" DATE NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "bundles" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "qrCode" TEXT NOT NULL,
    "size" TEXT NOT NULL,
    "colour" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "bundles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "scan_events" (
    "id" UUID NOT NULL,
    "bundleId" UUID NOT NULL,
    "stageId" INTEGER NOT NULL,
    "userId" UUID NOT NULL,
    "rejectedQty" INTEGER NOT NULL DEFAULT 0,
    "scannedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "active" BOOLEAN DEFAULT true,
    "voidedAt" TIMESTAMPTZ(3),
    "voidedById" UUID,
    CONSTRAINT "scan_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stages_name_key" ON "stages"("name");
CREATE UNIQUE INDEX "stages_sequence_key" ON "stages"("sequence");
CREATE UNIQUE INDEX "users_staffCode_key" ON "users"("staffCode");
CREATE UNIQUE INDEX "orders_code_key" ON "orders"("code");
CREATE UNIQUE INDEX "bundles_qrCode_key" ON "bundles"("qrCode");
CREATE INDEX "bundles_orderId_idx" ON "bundles"("orderId");
CREATE UNIQUE INDEX "scan_events_bundleId_stageId_active_key" ON "scan_events"("bundleId", "stageId", "active");

ALTER TABLE "users" ADD CONSTRAINT "users_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "stages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bundles" ADD CONSTRAINT "bundles_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "scan_events" ADD CONSTRAINT "scan_events_bundleId_fkey" FOREIGN KEY ("bundleId") REFERENCES "bundles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "scan_events" ADD CONSTRAINT "scan_events_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "scan_events" ADD CONSTRAINT "scan_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "scan_events" ADD CONSTRAINT "scan_events_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Basic data rules
ALTER TABLE "stages" ADD CHECK ("dailyCapacity" > 0);
ALTER TABLE "orders" ADD CHECK ("quantity" > 0);
ALTER TABLE "bundles" ADD CHECK ("quantity" > 0);
ALTER TABLE "scan_events" ADD CHECK ("rejectedQty" >= 0);
ALTER TABLE "scan_events" ADD CHECK ("active" IS NOT FALSE);

-- Block Supabase's public Data API. The API server connects as the table owner.
ALTER TABLE "stages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bundles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "scan_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
