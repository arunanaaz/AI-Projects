# Claude - Quick Start Guide

## How to Run the App

### Prerequisites
- Python 3.7+ installed
- pip (Python package manager)

### Quick Setup & Run

1. **Install Dependencies**
   ```bash
   pip install streamlit plotly pandas
   ```

2. **Run the Dashboard**
   ```bash
   streamlit run streamlit_dashboard.py
   ```

3. **Access the App**
   - Open your browser to: `http://localhost:8501`
   - The dashboard will load with live metrics and data

### Troubleshooting

**Command not found (streamlit)**
- Make sure Streamlit is installed: `pip install streamlit`
- Try: `python -m streamlit run streamlit_dashboard.py`

**Port already in use**
- Run on a different port: `streamlit run streamlit_dashboard.py --server.port 8502`

**Import errors**
- Ensure all packages are installed: `pip install streamlit plotly pandas`

### Stop the App
- Press `Ctrl+C` in the terminal
