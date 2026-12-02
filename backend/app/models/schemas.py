from typing import Literal, Optional
from pydantic import BaseModel, Field


class BoundingBox(BaseModel):
    x0: float
    y0: float
    x1: float
    y1: float


class OcrWord(BaseModel):
    id: str
    text: str
    confidence: float
    bbox: BoundingBox
    lineId: str
    isSuspicious: Optional[bool] = None
    suggestion: Optional[str] = None


class OcrLine(BaseModel):
    id: str
    text: str
    confidence: float
    bbox: BoundingBox
    words: list[OcrWord] = Field(default_factory=list)


class OcrBlock(BaseModel):
    id: str
    category: str = "paragraph"
    readingOrder: int = 0
    columnIndex: int = 0
    text: str
    confidence: float
    bbox: BoundingBox
    lines: list[OcrLine] = Field(default_factory=list)


class ExtractedTable(BaseModel):
    id: str
    pageNumber: int
    bbox: BoundingBox
    headers: list[str]
    rows: list[list[str]]


class PageResult(BaseModel):
    pageNumber: int
    width: int
    height: int
    imageDataUrl: str
    preprocessedDataUrl: Optional[str] = None
    sourceType: Literal["image", "pdf_text", "pdf_scanned"]
    status: str = "completed"
    progress: int = 100
    text: str
    editedText: str
    confidence: float
    lowConfidenceWordCount: int = 0
    blocks: list[OcrBlock] = Field(default_factory=list)
    words: list[OcrWord] = Field(default_factory=list)
    tables: list[ExtractedTable] = Field(default_factory=list)
    orientationDeg: Optional[int] = None
    processingMs: Optional[int] = None
    error: Optional[str] = None


class InvoiceReceiptFields(BaseModel):
    vendor: Optional[str] = None
    date: Optional[str] = None
    invoiceNumber: Optional[str] = None
    subtotal: Optional[str] = None
    tax: Optional[str] = None
    total: Optional[str] = None
    currency: Optional[str] = None


class OcrDocument(BaseModel):
    id: str
    name: str
    mimeType: str
    fileSize: int
    isPdf: bool
    pageCount: int
    language: str
    detectedLanguage: Optional[str] = None
    mode: Literal["quick", "advanced", "handwriting"]
    documentType: str = "general"
    status: str = "completed"
    createdAt: int
    updatedAt: int
    meanConfidence: float
    totalWords: int
    totalCharacters: int
    processingMs: int
    pages: list[PageResult]
    extractedFields: Optional[InvoiceReceiptFields] = None
    thumbnailDataUrl: Optional[str] = None


class JobSubmitResponse(BaseModel):
    job_id: str


class JobStatusResponse(BaseModel):
    job_id: str
    status: Literal["queued", "processing", "completed", "error", "cancelled"]
    progress: int
    message: str
    result: Optional[OcrDocument] = None
    error: Optional[str] = None


class HealthResponse(BaseModel):
    status: str
    paddleAvailable: bool
    version: str
    supportedLanguages: list[str]
