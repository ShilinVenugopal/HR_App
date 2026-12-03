-- CreateTable
CREATE TABLE "manual_wage_entries" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "costCode" "EmployeeCostCode" NOT NULL,
    "basicSalary" DECIMAL(14,2) NOT NULL,
    "netSalary" DECIMAL(14,2) NOT NULL,
    "grossSalary" DECIMAL(14,2) NOT NULL,
    "pt" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "pfEmployee" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "pfEmployer" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "esicEmployee" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "esicEmployer" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "manual_wage_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "manual_wage_entries_projectId_idx" ON "manual_wage_entries"("projectId");

-- CreateIndex
CREATE INDEX "manual_wage_entries_month_year_idx" ON "manual_wage_entries"("month", "year");

-- CreateIndex
CREATE UNIQUE INDEX "manual_wage_entries_projectId_month_year_costCode_key" ON "manual_wage_entries"("projectId", "month", "year", "costCode");

-- AddForeignKey
ALTER TABLE "manual_wage_entries" ADD CONSTRAINT "manual_wage_entries_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_wage_entries" ADD CONSTRAINT "manual_wage_entries_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "manual_wage_entries" ADD CONSTRAINT "manual_wage_entries_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
