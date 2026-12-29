"""Start file: uses Gemini for answers without changing the original code."""
import os
import traceback

import requests
from dotenv import load_dotenv
from fastapi import HTTPException
from fastapi.responses import JSONResponse

load_dotenv()  # must run before rag_pipeline reads the API keys

import rag_pipeline


def generate_answer(query, context_chunks):
    context = "\n\n".join(context_chunks)
    prompt = (
        "Answer the question using ONLY the context below. "
        "If the answer isn't in the context, say you don't have enough information.\n\n"
        f"Context:\n{context}\n\nQuestion: {query}"
    )
    res = requests.post(
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        headers={"Authorization": f"Bearer {os.getenv('GEMINI_API_KEY')}"},
        json={
            "model": os.getenv("GEMINI_MODEL", "gemini-flash-latest"),
            "messages": [{"role": "user", "content": prompt}],
        },
        timeout=60,
    )
    if not res.ok:
        print(res.status_code, res.text)
        raise HTTPException(502, f"Gemini request failed ({res.status_code})")
    return res.json()["choices"][0]["message"]["content"]


rag_pipeline.generate_answer = generate_answer

from main import app


@app.exception_handler(Exception)
def show_error(request, exc):
    traceback.print_exc()
    return JSONResponse(
        status_code=500,
        content={"detail": f"{type(exc).__name__}: {exc}"[:600]},
        headers={"Access-Control-Allow-Origin": "*"},
    )
