import json
import os
import sqlite3
import tempfile
from datetime import datetime
from typing import Any, Dict, List

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from openai import OpenAI
from pypdf import PdfReader
from werkzeug.utils import secure_filename


def create_app() -> Flask:
    load_dotenv()

    app = Flask(__name__)
    CORS(app, resources={r"/api/*": {"origins": "*"}})

    upload_dir = tempfile.gettempdir()
    db_path = os.path.join(os.path.dirname(__file__), "invoices.db")
    client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    model_name = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

    def init_db():
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS SalesOrderHeader (
                SalesOrderID INTEGER PRIMARY KEY AUTOINCREMENT,
                SalesOrderNumber TEXT UNIQUE,  -- Invoice Number
                OrderDate TEXT,                -- Invoice Date
                DueDate TEXT,
                ShipDate TEXT,
                CustomerID TEXT,               -- Customer ID from invoice
                CustomerName TEXT,             -- Customer Name
                AccountNumber TEXT,
                PurchaseOrderNumber TEXT,      -- P.O. #
                SalesPersonID TEXT,            -- Salesperson
                SubTotal REAL,
                TaxAmt REAL,                   -- Tax amount
                TaxRate REAL,                  -- Tax rate percentage
                Freight REAL,                  -- Shipping & Handling
                Other REAL,                    -- Other charges
                TotalDue REAL,                 -- Total amount
                Currency TEXT DEFAULT 'USD',
                BillToAddress TEXT,
                ShipToAddress TEXT,
                ShipVia TEXT,
                Terms TEXT,
                SourceFile TEXT,
                CreatedAt TEXT NOT NULL,
                UpdatedAt TEXT NOT NULL
            )
        """
        )
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS SalesOrderDetail (
                SalesOrderDetailID INTEGER PRIMARY KEY AUTOINCREMENT,
                SalesOrderID INTEGER NOT NULL,
                LineNumber INTEGER NOT NULL,
                ItemNumber TEXT,               -- Item # from invoice
                ProductID TEXT,                -- Product ID if available
                Product TEXT NOT NULL,          -- Product Description
                OrderQty REAL NOT NULL,         -- Quantity
                UnitPrice REAL NOT NULL,
                UnitPriceDiscount REAL DEFAULT 0,
                LineTotal REAL NOT NULL,
                FOREIGN KEY (SalesOrderID) REFERENCES SalesOrderHeader(SalesOrderID)
            )
        """
        )
        conn.commit()
        conn.close()

    init_db()

    def extract_text_from_pdf(path: str) -> str:
        reader = PdfReader(path)
        parts: List[str] = []
        for page in reader.pages:
            text = page.extract_text() or ""
            parts.append(text)
        return "\n\n".join(parts)

    def run_llm_extraction(invoice_text: str, source_file: str) -> Dict[str, Any]:
        """
        Call the LLM to extract structured invoice data matching SalesOrderHeader/SalesOrderDetail structure.
        """
        system_msg = (
            "You are an assistant that extracts structured data from sales invoices. "
            "Extract all available fields to match SalesOrderHeader and SalesOrderDetail tables. "
            "Return ONLY a valid JSON object, no prose, matching this schema:\n"
            "{\n"
            '  "sales_order_number": string,  // Invoice Number\n'
            '  "order_date": string,  // Invoice Date (ISO format if possible)\n'
            '  "due_date": string,  // Due Date if available\n'
            '  "ship_date": string,  // Ship Date if available\n'
            '  "customer_id": string,  // Customer ID\n'
            '  "customer_name": string,  // Customer Name\n'
            '  "account_number": string,  // Account Number if available\n'
            '  "purchase_order_number": string,  // P.O. #\n'
            '  "salesperson": string,  // Salesperson name or ID\n'
            '  "subtotal": number,  // Subtotal before tax\n'
            '  "tax_rate": number,  // Tax rate as percentage (e.g., 6.875)\n'
            '  "tax_amt": number,  // Tax amount\n'
            '  "freight": number,  // Shipping & Handling\n'
            '  "other": number,  // Other charges\n'
            '  "total_due": number,  // Total amount\n'
            '  "currency": string,  // Currency code (default: USD)\n'
            '  "bill_to_address": string,  // Bill To address (combined)\n'
            '  "ship_to_address": string,  // Ship To address (combined)\n'
            '  "ship_via": string,  // Ship Via method\n'
            '  "terms": string,  // Payment terms\n'
            '  "line_items": [\n'
            "    {\n"
            '      "line_number": number,\n'
            '      "item_number": string,  // Item #\n'
            '      "product": string,  // Product Description\n'
            '      "product_id": string,  // Product ID if available\n'
            '      "quantity": number,\n'
            '      "unit_price": number,\n'
            '      "unit_price_discount": number,  // Discount if any\n'
            '      "line_total": number\n'
            "    }\n"
            "  ]\n"
            "}\n"
        )

        user_msg = (
            "Extract the structured invoice data from the following invoice text. "
            "If a field is missing, make a best guess or use null.\n\n"
            f"Source file: {source_file}\n\n"
            f"Invoice text:\n{invoice_text}"
        )

        completion = client.chat.completions.create(
            model=model_name,
            messages=[
                {"role": "system", "content": system_msg},
                {"role": "user", "content": user_msg},
            ],
            response_format={"type": "json_object"},
        )

        content = completion.choices[0].message.content
        data = json.loads(content)
        data["source_file"] = source_file
        
        mapped_data = {
            "invoice_number": data.get("sales_order_number") or data.get("invoice_number", ""),
            "customer_name": data.get("customer_name", ""),
            "customer_id": data.get("customer_id", ""),
            "invoice_date": data.get("order_date") or data.get("invoice_date", ""),
            "due_date": data.get("due_date", ""),
            "ship_date": data.get("ship_date", ""),
            "purchase_order_number": data.get("purchase_order_number", ""),
            "salesperson": data.get("salesperson", ""),
            "subtotal": data.get("subtotal", 0),
            "tax_rate": data.get("tax_rate", 0),
            "tax_amt": data.get("tax_amt", 0),
            "freight": data.get("freight", 0),
            "other": data.get("other", 0),
            "total_amount": data.get("total_due") or data.get("total_amount", 0),
            "currency": data.get("currency", "USD"),
            "bill_to_address": data.get("bill_to_address", ""),
            "ship_to_address": data.get("ship_to_address", ""),
            "ship_via": data.get("ship_via", ""),
            "terms": data.get("terms", ""),
            "account_number": data.get("account_number", ""),
            "line_items": [
                {
                    "line_number": item.get("line_number", idx + 1),
                    "item_number": item.get("item_number", ""),
                    "product": item.get("product", ""),
                    "product_id": item.get("product_id", ""),
                    "quantity": item.get("quantity", 0),
                    "unit_price": item.get("unit_price", 0),
                    "unit_price_discount": item.get("unit_price_discount", 0),
                    "line_total": item.get("line_total", 0),
                }
                for idx, item in enumerate(data.get("line_items", []))
            ],
            "source_file": source_file,
        }
        return mapped_data

    def save_invoice_to_db(invoice_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Save extracted invoice to database (SalesOrderHeader and SalesOrderDetail).
        Returns the saved invoice with database IDs.
        """
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        now = datetime.utcnow().isoformat()

        try:
            invoice_number = invoice_data.get("invoice_number") or invoice_data.get("sales_order_number", "")
            cursor.execute(
                "SELECT SalesOrderID FROM SalesOrderHeader WHERE SalesOrderNumber = ?",
                (invoice_number,),
            )
            existing = cursor.fetchone()

            if existing:
                sales_order_id = existing[0]
                cursor.execute(
                    """
                    UPDATE SalesOrderHeader
                    SET SalesOrderNumber = ?, OrderDate = ?, DueDate = ?, ShipDate = ?,
                        CustomerID = ?, CustomerName = ?, AccountNumber = ?,
                        PurchaseOrderNumber = ?, SalesPersonID = ?,
                        SubTotal = ?, TaxRate = ?, TaxAmt = ?, Freight = ?, Other = ?,
                        TotalDue = ?, Currency = ?, BillToAddress = ?, ShipToAddress = ?,
                        ShipVia = ?, Terms = ?, SourceFile = ?, UpdatedAt = ?
                    WHERE SalesOrderID = ?
                """,
                    (
                        invoice_number,
                        invoice_data.get("invoice_date") or invoice_data.get("order_date", ""),
                        invoice_data.get("due_date", ""),
                        invoice_data.get("ship_date", ""),
                        invoice_data.get("customer_id", ""),
                        invoice_data.get("customer_name", ""),
                        invoice_data.get("account_number", ""),
                        invoice_data.get("purchase_order_number", ""),
                        invoice_data.get("salesperson", ""),
                        invoice_data.get("subtotal", 0),
                        invoice_data.get("tax_rate", 0),
                        invoice_data.get("tax_amt", 0),
                        invoice_data.get("freight", 0),
                        invoice_data.get("other", 0),
                        invoice_data.get("total_amount") or invoice_data.get("total_due", 0),
                        invoice_data.get("currency", "USD"),
                        invoice_data.get("bill_to_address", ""),
                        invoice_data.get("ship_to_address", ""),
                        invoice_data.get("ship_via", ""),
                        invoice_data.get("terms", ""),
                        invoice_data.get("source_file", ""),
                        now,
                        sales_order_id,
                    ),
                )
                cursor.execute(
                    "DELETE FROM SalesOrderDetail WHERE SalesOrderID = ?",
                    (sales_order_id,),
                )
            else:
                cursor.execute(
                    """
                    INSERT INTO SalesOrderHeader
                    (SalesOrderNumber, OrderDate, DueDate, ShipDate, CustomerID, CustomerName,
                     AccountNumber, PurchaseOrderNumber, SalesPersonID, SubTotal, TaxRate, TaxAmt,
                     Freight, Other, TotalDue, Currency, BillToAddress, ShipToAddress,
                     ShipVia, Terms, SourceFile, CreatedAt, UpdatedAt)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                    (
                        invoice_number,
                        invoice_data.get("invoice_date") or invoice_data.get("order_date", ""),
                        invoice_data.get("due_date", ""),
                        invoice_data.get("ship_date", ""),
                        invoice_data.get("customer_id", ""),
                        invoice_data.get("customer_name", ""),
                        invoice_data.get("account_number", ""),
                        invoice_data.get("purchase_order_number", ""),
                        invoice_data.get("salesperson", ""),
                        invoice_data.get("subtotal", 0),
                        invoice_data.get("tax_rate", 0),
                        invoice_data.get("tax_amt", 0),
                        invoice_data.get("freight", 0),
                        invoice_data.get("other", 0),
                        invoice_data.get("total_amount") or invoice_data.get("total_due", 0),
                        invoice_data.get("currency", "USD"),
                        invoice_data.get("bill_to_address", ""),
                        invoice_data.get("ship_to_address", ""),
                        invoice_data.get("ship_via", ""),
                        invoice_data.get("terms", ""),
                        invoice_data.get("source_file", ""),
                        now,
                        now,
                    ),
                )
                sales_order_id = cursor.lastrowid

            for item in invoice_data.get("line_items", []):
                cursor.execute(
                    """
                    INSERT INTO SalesOrderDetail
                    (SalesOrderID, LineNumber, ItemNumber, ProductID, Product, OrderQty, UnitPrice, UnitPriceDiscount, LineTotal)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                    (
                        sales_order_id,
                        item.get("line_number", 0),
                        item.get("item_number", ""),
                        item.get("product_id", ""),
                        item.get("product", ""),
                        item.get("quantity", 0),
                        item.get("unit_price", 0),
                        item.get("unit_price_discount", 0),
                        item.get("line_total", 0),
                    ),
                )

            conn.commit()

            cursor.execute(
                """
                SELECT SalesOrderID, SalesOrderNumber, OrderDate, DueDate, ShipDate,
                       CustomerID, CustomerName, AccountNumber, PurchaseOrderNumber,
                       SalesPersonID, SubTotal, TaxRate, TaxAmt, Freight, Other,
                       TotalDue, Currency, BillToAddress, ShipToAddress, ShipVia, Terms,
                       SourceFile, CreatedAt, UpdatedAt
                FROM SalesOrderHeader
                WHERE SalesOrderID = ?
            """,
                (sales_order_id,),
            )
            header = cursor.fetchone()

            cursor.execute(
                """
                SELECT LineNumber, ItemNumber, ProductID, Product, OrderQty, UnitPrice, UnitPriceDiscount, LineTotal
                FROM SalesOrderDetail
                WHERE SalesOrderID = ?
                ORDER BY LineNumber
            """,
                (sales_order_id,),
            )
            details = cursor.fetchall()

            result = {
                "sales_order_id": header[0],
                "sales_order_number": header[1],
                "invoice_number": header[1],
                "order_date": header[2],
                "invoice_date": header[2],
                "due_date": header[3],
                "ship_date": header[4],
                "customer_id": header[5],
                "customer_name": header[6],
                "account_number": header[7],
                "purchase_order_number": header[8],
                "salesperson": header[9],
                "subtotal": header[10],
                "tax_rate": header[11],
                "tax_amt": header[12],
                "freight": header[13],
                "other": header[14],
                "total_due": header[15],
                "total_amount": header[15],  # Alias
                "currency": header[16],
                "bill_to_address": header[17],
                "ship_to_address": header[18],
                "ship_via": header[19],
                "terms": header[20],
                "source_file": header[21],
                "created_at": header[22],
                "updated_at": header[23],
                "line_items": [
                    {
                        "line_number": d[0],
                        "item_number": d[1],
                        "product_id": d[2],
                        "product": d[3],
                        "quantity": d[4],
                        "order_qty": d[4],
                        "unit_price": d[5],
                        "unit_price_discount": d[6],
                        "line_total": d[7],
                    }
                    for d in details
                ],
            }
            return result
        except Exception as e:
            conn.rollback()
            raise e
        finally:
            conn.close()

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "service": "document-extraction-backend"})

    @app.post("/api/upload")
    def upload():
        if "file" not in request.files:
            return jsonify({"error": "No file part"}), 400

        file = request.files["file"]

        if file.filename == "":
            return jsonify({"error": "No selected file"}), 400

        filename = secure_filename(file.filename)
        save_path = os.path.join(upload_dir, filename)
        file.save(save_path)

        try:
            ext = os.path.splitext(filename)[1].lower()
            if ext == ".pdf":
                invoice_text = extract_text_from_pdf(save_path)
            else:
                with open(save_path, "r", encoding="utf-8", errors="ignore") as f:
                    invoice_text = f.read()

            extracted = run_llm_extraction(invoice_text, filename)
            return jsonify({"status": "processed", "data": extracted})
        except Exception as exc:
            return (
                jsonify(
                    {
                        "status": "error",
                        "message": "Failed to extract invoice with LLM",
                        "details": str(exc),
                    }
                ),
                500,
            )

    @app.post("/api/save")
    def save():
        """Save or update an invoice in the database."""
        try:
            data = request.get_json()
            if not data:
                return jsonify({"error": "No data provided"}), 400

            saved = save_invoice_to_db(data)
            return jsonify({"status": "saved", "data": saved})
        except Exception as exc:
            return (
                jsonify(
                    {
                        "status": "error",
                        "message": "Failed to save invoice",
                        "details": str(exc),
                    }
                ),
                500,
            )

    @app.get("/api/invoices")
    def list_invoices():
        """List all saved invoices."""
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()

        try:
            cursor.execute(
                """
                SELECT SalesOrderID, SalesOrderNumber, OrderDate, CustomerName, TotalDue, Currency, SourceFile, CreatedAt
                FROM SalesOrderHeader
                ORDER BY CreatedAt DESC
                LIMIT 100
            """
            )
            headers = cursor.fetchall()

            result = []
            for header in headers:
                sales_order_id = header[0]
                cursor.execute(
                    """
                    SELECT LineNumber, ItemNumber, ProductID, Product, OrderQty, UnitPrice, LineTotal
                    FROM SalesOrderDetail
                    WHERE SalesOrderID = ?
                    ORDER BY LineNumber
                """,
                    (sales_order_id,),
                )
                details = cursor.fetchall()

                result.append(
                    {
                        "sales_order_id": header[0],
                        "sales_order_number": header[1],
                        "invoice_number": header[1],
                        "order_date": header[2],
                        "invoice_date": header[2],
                        "customer_name": header[3],
                        "total_due": header[4],
                        "total_amount": header[4],
                        "currency": header[5],
                        "source_file": header[6],
                        "created_at": header[7],
                        "line_items": [
                            {
                                "line_number": d[0],
                                "item_number": d[1],
                                "product_id": d[2],
                                "product": d[3],
                                "quantity": d[4],
                                "order_qty": d[4],
                                "unit_price": d[5],
                                "line_total": d[6],
                            }
                            for d in details
                        ],
                    }
                )

            return jsonify({"status": "ok", "data": result})
        finally:
            conn.close()

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True)

