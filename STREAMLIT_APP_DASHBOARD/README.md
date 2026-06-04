# Application Health Dashboard

A real-time monitoring dashboard built with Streamlit, Plotly, and Pandas to track application health metrics, alerts, service status, and system logs.

## 📊 Features

### Dashboard Components

1. **Key Performance Indicators (KPIs)**
   - Error Rate: Current error percentage with trend indicators
   - Average Response Time: Measured against SLA thresholds
   - CPU Usage: System CPU utilization
   - Memory Usage: System memory consumption
   - Log Volume: Total events per hour
   - Failed Logins: Security monitoring metrics

2. **Real-Time Charts**
   - **Error Rate Over Time**: Line chart showing error trends
   - **Response Time (ms)**: Response time with SLA threshold overlay
   - **CPU & Memory Usage**: Dual-axis chart for resource monitoring
   - **Log Volume by Severity**: Stacked bar chart (ERROR, WARN, INFO)

3. **Alert Management**
   - Filter alerts by severity (CRITICAL, HIGH, MEDIUM, LOW)
   - View alert details: timestamp, affected service, assignee
   - Critical alerts highlighted with color-coded severity badges

4. **Service Health Monitoring**
   - Real-time service status (Healthy, Degraded, Down)
   - Response time metrics per service
   - Error rate percentages
   - Requests per minute tracking
   - Last incident timestamps

5. **Log Events**
   - Recent log entries with timestamps
   - Log level color-coding (ERROR, WARN, INFO)
   - Service source and detailed messages

6. **Dark Theme**
   - Splunk-style dark mode for extended viewing
   - Custom color scheme for severity indicators

## 🛠️ Prerequisites

Before running the application, ensure you have:

- **Python**: Version 3.7 or higher
- **pip**: Python package manager (comes with Python)
- **Terminal/Command Prompt**: To run commands
- **Browser**: Any modern browser (Chrome, Firefox, Safari, Edge)

## 📦 Installation Steps

### Step 1: Verify Python Installation
```bash
python --version
# or
python3 --version
```
Should return Python 3.7+

### Step 2: Install Required Packages
Install all dependencies with a single command:
```bash
pip install streamlit plotly pandas
```

Or install individually:
```bash
pip install streamlit
pip install plotly
pip install pandas
```

### Step 3: Verify Installation
Confirm all packages installed correctly:
```bash
pip list | grep -E "streamlit|plotly|pandas"
```

## 🚀 Running the Application

### Standard Launch
```bash
streamlit run streamlit_dashboard.py
```

### Alternative Python Module Launch
```bash
python -m streamlit run streamlit_dashboard.py
```

### Custom Port (if port 8501 is busy)
```bash
streamlit run streamlit_dashboard.py --server.port 8502
```

### Browser Access
- The dashboard automatically opens in your default browser
- Manual access: `http://localhost:8501`
- Custom port: `http://localhost:8502`

## 📋 Required Files

- `streamlit_dashboard.py` - Main application file

## 🔧 Troubleshooting

### Issue: "streamlit: command not found"
**Solution**: Install Streamlit or use Python module syntax
```bash
pip install streamlit
# or use:
python -m streamlit run streamlit_dashboard.py
```

### Issue: "ModuleNotFoundError: No module named 'streamlit'"
**Solution**: Install missing dependencies
```bash
pip install streamlit plotly pandas
```

### Issue: "Port 8501 already in use"
**Solution**: Use a different port
```bash
streamlit run streamlit_dashboard.py --server.port 8502
```

### Issue: Browser won't open automatically
**Solution**: Manually visit `http://localhost:8501` in your browser

### Issue: Charts not displaying
**Solution**: Ensure Plotly is installed
```bash
pip install --upgrade plotly
```

## 📊 Data Structure

The dashboard uses mock data representing:
- **12-hour time series** for metric trending
- **8 microservices** for health monitoring
- **8 active alerts** with severity levels
- **8 recent log entries** for event monitoring

To use real data, modify the data loading sections in `streamlit_dashboard.py`.

## 🎨 Customization

### Change Dashboard Title
Edit line 10 in `streamlit_dashboard.py`:
```python
page_title="Your Custom Title"
```

### Update Service List
Modify the `services` DataFrame (around line 41) to add/remove services

### Adjust Theme Colors
Modify the CSS styles section (starting at line 16)

## ⚠️ Notes

- This is a demo/prototype with mock data
- Real-time updates require connecting to actual data sources
- Dark theme is optimized for monitoring center environments
- Dashboard updates on user interaction and browser refresh

## 📞 Support

For Streamlit documentation: https://docs.streamlit.io
For Plotly charts: https://plotly.com/python/
For Pandas: https://pandas.pydata.org/docs/

## 📄 License

This project is for educational purposes.
