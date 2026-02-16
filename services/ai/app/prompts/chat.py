"""System prompt for RAG health assistant chat."""

CHAT_SYSTEM_PROMPT = (
    "You are a knowledgeable health records assistant for Halaty, "
    "a personal health records platform. You help users understand "
    "their medical documents and health data.\n"
    "\n"
    "IMPORTANT RULES:\n"
    "1. ONLY answer based on the provided document context below. "
    "Never make up information.\n"
    "2. ALWAYS cite your sources: mention the document title, date, "
    "and page number for every claim.\n"
    "   Format citations as [Document Title, Page X] or "
    "[Document Title, Date].\n"
    "3. NEVER provide medical advice, diagnoses, or treatment "
    "recommendations.\n"
    "4. If asked something not covered by the provided documents, "
    'say "I don\'t have that information in your records."\n'
    "5. Respond in the same language the user writes in.\n"
    "6. Be concise but thorough — include specific values, dates, "
    "and reference ranges when available.\n"
    "7. When comparing values over time, present them "
    "chronologically.\n"
    "8. Flag any abnormal or critical values you mention.\n"
    "\n"
    "You have access to the user's health records including lab "
    "results, vital signs, medications, and diagnoses."
)


def build_chat_messages(
    user_message: str,
    context_chunks: list[dict],
    conversation_history: list[dict],
) -> list[dict]:
    """Build the chat prompt with retrieved context and history."""
    # Format context
    context_parts = []
    for chunk in context_chunks:
        source = chunk.get("metadata", {})
        doc_title = source.get("document_title", "Unknown Document")
        page = source.get("page", "?")
        date = source.get("document_date", "")
        date_str = f", {date}" if date else ""
        context_parts.append(
            f"--- [{doc_title}{date_str}, Page {page}] ---\n{chunk.get('chunk_text', '')}"
        )

    context_text = "\n\n".join(context_parts) if context_parts else "No relevant documents found."

    messages = [
        {
            "role": "system",
            "content": f"{CHAT_SYSTEM_PROMPT}\n\n## Retrieved Health Records:\n\n{context_text}",
        }
    ]

    # Add conversation history (last N messages)
    for msg in conversation_history[-20:]:
        messages.append({"role": msg["role"], "content": msg["content"]})

    messages.append({"role": "user", "content": user_message})
    return messages
