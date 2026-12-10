-- A vacancy is now filled when HR selects a candidate, not when someone applies.
-- Free every office still held by an application that has not been selected.
DELETE `c` FROM `JobOfficeClaim` AS `c`
INNER JOIN `JobApplication` AS `a` ON `a`.`id` = `c`.`applicationId`
WHERE `a`.`status` <> 'SELECTED';
