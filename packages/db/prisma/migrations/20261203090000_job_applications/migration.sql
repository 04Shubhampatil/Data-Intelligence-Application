-- Public job applications (/jobs), 2026-12-03. Hand-written; table names in schema case.
CREATE TABLE `JobApplication` (
  `id` VARCHAR(32) NOT NULL,
  `positionSlug` VARCHAR(80) NOT NULL,
  `districtId` VARCHAR(191) NULL,
  `fullName` VARCHAR(150) NOT NULL,
  `mobile` VARCHAR(10) NOT NULL,
  `preference` VARCHAR(200) NULL,
  `status` ENUM('PENDING', 'SHORTLISTED', 'SELECTED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
  `reviewNote` VARCHAR(300) NULL,
  `reviewedById` VARCHAR(191) NULL,
  `reviewedAt` DATETIME(3) NULL,
  `payloadEncrypted` LONGTEXT NOT NULL,
  `files` JSON NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `JobApplication_positionSlug_mobile_key`(`positionSlug`, `mobile`),
  INDEX `JobApplication_status_createdAt_idx`(`status`, `createdAt`),
  INDEX `JobApplication_districtId_idx`(`districtId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `JobApplication` ADD CONSTRAINT `JobApplication_districtId_fkey` FOREIGN KEY (`districtId`) REFERENCES `District`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
