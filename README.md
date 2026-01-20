## Document Extraction Case Study App

A full‑stack application for extracting structured data from invoices using AI/LLM technology. Built with React/Next.js frontend and Flask backend.

### Features

✅ **Document Upload**: Upload PDF or text invoice files  
✅ **AI-Powered Extraction**: Uses OpenAI LLM to extract structured invoice data  
✅ **Editable UI**: Edit extracted fields directly in the interface  
✅ **Database Storage**: Saves to SQLite database with SalesOrderHeader/SalesOrderDetail structure  
✅ **Real-time Processing**: Fast, seamless document processing and UI updates  
✅ **Sample Invoices**: Includes multiple invoice templates for demonstration  

### Project Structure

- `frontend/` – Next.js (React) app for UI, upload, editing, and visualization
- `backend/` – Flask API for document upload, LLM extraction, and database persistence
- `sample_invoices/` – Sample invoice templates for testing
- `SCALING_STRATEGIES.md` – Comprehensive scaling and production deployment guide

### Prerequisites

- Node.js (LTS) and npm or yarn
- Python 3.10+ and `pip`
- OpenAI API key (for LLM extraction)

### Setup – Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Set your OpenAI API key
export OPENAI_API_KEY=your_openai_key_here  # or create a .env file
export OPENAI_MODEL=gpt-4o-mini            # optional, defaults to gpt-4o-mini

flask --app app run --debug
```

The backend will start on `http://127.0.0.1:5000` and automatically create `invoices.db` SQLite database.

### Setup – Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend will start on `http://localhost:3000`.

### Usage

1. **Upload an Invoice**: Click "Choose file" and select a PDF or text invoice file
2. **Review Extraction**: The LLM will extract invoice data and display it in the UI
3. **Edit Fields**: Click on any field to edit the extracted values
4. **Save to Database**: Click "Save to Database" to persist the invoice to SalesOrderHeader/SalesOrderDetail tables

### API Endpoints

- `GET /api/health` - Health check
- `POST /api/upload` - Upload and extract invoice
- `POST /api/save` - Save/update invoice in database
- `GET /api/invoices` - List all saved invoices

### Sample Invoices

Test the application with the sample invoices in `sample_invoices/`:
- `invoice_1.txt` - Standard business invoice format
- `invoice_2.txt` - Manufacturing/industrial invoice format
- `invoice_3.txt` - Digital services subscription invoice format

### Database Schema

The application uses SQLite with two main tables:

**SalesOrderHeader**:
- SalesOrderID (Primary Key)
- InvoiceNumber, CustomerName, InvoiceDate
- TotalAmount, Currency
- SourceFile, CreatedAt, UpdatedAt

**SalesOrderDetail**:
- SalesOrderDetailID (Primary Key)
- SalesOrderID (Foreign Key)
- LineNumber, Product, Quantity
- UnitPrice, LineTotal

### Scaling & Production

See `SCALING_STRATEGIES.md` for comprehensive guidance on:
- Database scaling (PostgreSQL migration)
- File storage (S3/cloud storage)
- Async processing and job queues
- Load balancing and API optimization
- Monitoring and observability
- Security and compliance
- Cost optimization strategies

