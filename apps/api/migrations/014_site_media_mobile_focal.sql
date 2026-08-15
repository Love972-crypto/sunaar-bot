ALTER TABLE site_media_assets ADD COLUMN focal_mobile_x REAL NOT NULL DEFAULT 0.5 CHECK (focal_mobile_x >= 0 AND focal_mobile_x <= 1);
ALTER TABLE site_media_assets ADD COLUMN focal_mobile_y REAL NOT NULL DEFAULT 0.5 CHECK (focal_mobile_y >= 0 AND focal_mobile_y <= 1);
