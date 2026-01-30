-- Migration: 00016_triggers.sql
-- Purpose: Create updated_at triggers for all tables
-- Layer: Core (Portable PostgreSQL)

-- Users
CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Profiles
CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Documents
CREATE TRIGGER update_documents_updated_at
    BEFORE UPDATE ON documents
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Imaging Studies
CREATE TRIGGER update_imaging_studies_updated_at
    BEFORE UPDATE ON imaging_studies
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Lab Results
CREATE TRIGGER update_lab_results_updated_at
    BEFORE UPDATE ON lab_results
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Vital Signs
CREATE TRIGGER update_vital_signs_updated_at
    BEFORE UPDATE ON vital_signs
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Case Studies
CREATE TRIGGER update_case_studies_updated_at
    BEFORE UPDATE ON case_studies
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Shares
CREATE TRIGGER update_shares_updated_at
    BEFORE UPDATE ON shares
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Medications
CREATE TRIGGER update_medications_updated_at
    BEFORE UPDATE ON medications
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Subscriptions
CREATE TRIGGER update_subscriptions_updated_at
    BEFORE UPDATE ON subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- AI Credits
CREATE TRIGGER update_ai_credits_updated_at
    BEFORE UPDATE ON ai_credits
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Storage Usage
CREATE TRIGGER update_storage_usage_updated_at
    BEFORE UPDATE ON storage_usage
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
