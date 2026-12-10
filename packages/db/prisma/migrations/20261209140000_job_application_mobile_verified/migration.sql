-- Applications sent while signed in to the candidate portal carry an OTP-verified mobile.
ALTER TABLE `JobApplication` ADD COLUMN `mobileVerified` BOOLEAN NOT NULL DEFAULT false;
