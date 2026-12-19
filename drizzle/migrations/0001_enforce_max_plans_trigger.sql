CREATE TRIGGER IF NOT EXISTS `enforce_max_plans_per_user`
BEFORE INSERT ON `floor_plans`
FOR EACH ROW
WHEN (SELECT COUNT(*) FROM `floor_plans` WHERE `owner_line_user_id` = NEW.`owner_line_user_id`) >= 5
BEGIN
  SELECT RAISE(ABORT, 'MAX_PLANS_PER_USER_EXCEEDED');
END;