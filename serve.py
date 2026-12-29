"""Start file that leaves the original code unchanged: uvicorn serve:app"""
import os
from dotenv import load_dotenv

load_dotenv()  # must run before rag_pipeline reads the API keys

import rag_pipeline

# Optional: set GROQ_MODEL to replace the model named in rag_pipeline.py
model = os.getenv("GROQ_MODEL")
if model:
    original = rag_pipeline.ChatGroq
    rag_pipeline.ChatGroq = lambda **kw: original(**{**kw, "model": model})

from main import app
