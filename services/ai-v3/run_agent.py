"""Start the LiveKit voice agent worker.

Usage:
    cd services/ai-v3
    python run_agent.py dev        # development mode
    python run_agent.py start      # production mode
"""

from dotenv import load_dotenv

load_dotenv()  # Load .env before LiveKit SDK reads LIVEKIT_URL etc.

from livekit import agents  # noqa: E402

from app.agent.voice_agent import server  # noqa: E402

if __name__ == "__main__":
    agents.cli.run_app(server)
