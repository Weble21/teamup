CREATE TABLE match_record_sheets (
    match_id BIGINT NOT NULL PRIMARY KEY,
    file_name VARCHAR(255) NOT NULL,
    media_type VARCHAR(100) NOT NULL,
    contents MEDIUMBLOB NOT NULL,
    CONSTRAINT fk_record_sheet_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
);
