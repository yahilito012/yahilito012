from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone
from contextlib import asynccontextmanager
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection variables
mongo_url = os.environ['MONGO_URL']
client = None
db = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    global client, db
    client = AsyncIOMotorClient(mongo_url)
    db = client[os.environ['DB_NAME']]
    logger.info("MongoDB connection established")
    yield
    # Shutdown
    client.close()
    logger.info("MongoDB connection closed")

# Create the main app with lifespan
app = FastAPI(lifespan=lifespan)

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# Define Models
class StatusCheck(BaseModel):
    model_config = ConfigDict(extra="ignore")  # Ignore MongoDB's _id field
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class StatusCheckCreate(BaseModel):
    client_name: str

class AnalyzeScreenRequest(BaseModel):
    image_base64: str
    question: Optional[str] = "¿Qué ves en esta pantalla? Describe detalladamente."
    session_id: str = Field(default_factory=lambda: str(uuid.uuid4()))

class AnalyzeScreenResponse(BaseModel):
    response: str
    session_id: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ChatRequest(BaseModel):
    question: str
    session_id: str
    image_base64: Optional[str] = None

# Add your routes to the router instead of directly to app
@api_router.get("/")
async def root():
    return {"message": "Hello World"}

@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(input: StatusCheckCreate):
    status_dict = input.model_dump()
    status_obj = StatusCheck(**status_dict)
    
    # Convert to dict and serialize datetime to ISO string for MongoDB
    doc = status_obj.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    
    _ = await db.status_checks.insert_one(doc)
    return status_obj

@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks():
    # Exclude MongoDB's _id field from the query results
    status_checks = await db.status_checks.find({}, {"_id": 0}).to_list(1000)
    
    # Convert ISO string timestamps back to datetime objects
    for check in status_checks:
        if isinstance(check['timestamp'], str):
            check['timestamp'] = datetime.fromisoformat(check['timestamp'])
    
    return status_checks

@api_router.post("/analyze-screen", response_model=AnalyzeScreenResponse)
async def analyze_screen(request: AnalyzeScreenRequest):
    try:
        # Initialize LlmChat with GPT-4 Vision
        api_key = os.environ.get('EMERGENT_LLM_KEY')
        if not api_key:
            raise HTTPException(status_code=500, detail="API key not configured")
        
        chat = LlmChat(
            api_key=api_key,
            session_id=request.session_id,
            system_message="Eres un asistente visual inteligente que ayuda a los usuarios analizando lo que ven en su pantalla. Responde en español de manera clara, útil y concisa."
        ).with_model("openai", "gpt-4o")
        
        # Create image content from base64
        image_content = ImageContent(image_base64=request.image_base64)
        
        # Create user message with image
        user_message = UserMessage(
            text=request.question,
            file_contents=[image_content]
        )
        
        # Send message and get response
        response = await chat.send_message(user_message)
        
        # Store in database
        capture_doc = {
            "id": str(uuid.uuid4()),
            "session_id": request.session_id,
            "question": request.question,
            "response": response,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        await db.screen_captures.insert_one(capture_doc)
        
        return AnalyzeScreenResponse(
            response=response,
            session_id=request.session_id,
            timestamp=datetime.now(timezone.utc)
        )
    except Exception as e:
        logger.error(f"Error analyzing screen: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.post("/chat")
async def chat_with_ai(request: ChatRequest):
    try:
        api_key = os.environ.get('EMERGENT_LLM_KEY')
        if not api_key:
            raise HTTPException(status_code=500, detail="API key not configured")
        
        chat = LlmChat(
            api_key=api_key,
            session_id=request.session_id,
            system_message="Eres un asistente visual inteligente. Responde en español de manera clara y útil."
        ).with_model("openai", "gpt-4o")
        
        # Create user message
        if request.image_base64:
            image_content = ImageContent(image_base64=request.image_base64)
            user_message = UserMessage(
                text=request.question,
                file_contents=[image_content]
            )
        else:
            user_message = UserMessage(text=request.question)
        
        response = await chat.send_message(user_message)
        
        return {"response": response, "session_id": request.session_id}
    except Exception as e:
        logger.error(f"Error in chat: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/capture-history/{session_id}")
async def get_capture_history(session_id: str):
    try:
        captures = await db.screen_captures.find(
            {"session_id": session_id}, 
            {"_id": 0}
        ).sort("timestamp", -1).limit(20).to_list(20)
        return {"captures": captures}
    except Exception as e:
        logger.error(f"Error getting history: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)