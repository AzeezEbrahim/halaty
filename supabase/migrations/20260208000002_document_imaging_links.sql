-- Link documents to imaging studies within a case study
ALTER TABLE case_study_items
  ADD COLUMN linked_imaging_item_id UUID REFERENCES case_study_items(id) ON DELETE SET NULL;

CREATE INDEX idx_case_study_items_linked_imaging
  ON case_study_items(linked_imaging_item_id)
  WHERE linked_imaging_item_id IS NOT NULL;
