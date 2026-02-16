"""Tests for Flow A LLM response parsing."""

from app.services.extraction.flow_a import _parse_llm_response


def test_parse_valid_json(sample_extraction_result):
    """Test parsing a valid JSON response."""
    import json

    response = json.dumps(sample_extraction_result)
    result = _parse_llm_response(response)
    assert result.document_type == "Lab Report"
    assert len(result.lab_results) == 3
    assert result.lab_results[0].test_name == "Hemoglobin"
    assert result.lab_results[0].value == 14.2


def test_parse_json_in_code_block(sample_extraction_result):
    """Test parsing JSON wrapped in markdown code block."""
    import json

    response = f"Here are the results:\n```json\n{json.dumps(sample_extraction_result)}\n```"
    result = _parse_llm_response(response)
    assert len(result.lab_results) == 3


def test_parse_invalid_json():
    """Test handling of invalid JSON response."""
    result = _parse_llm_response("This is not JSON at all")
    assert len(result.lab_results) == 0
    assert result.summary != ""


def test_parse_partial_data():
    """Test parsing response with some invalid entries."""
    import json

    data = {
        "lab_results": [
            {"test_name": "Hemoglobin", "value": 14.2, "unit": "g/dL"},
            {"test_name": "", "value": "not a number", "unit": ""},  # Invalid
        ],
        "vital_signs": [],
        "medications": [],
        "diagnoses": [],
    }
    result = _parse_llm_response(json.dumps(data))
    # First result should parse, second may be skipped
    assert len(result.lab_results) >= 1
