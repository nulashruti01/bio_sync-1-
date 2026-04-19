# Bio-Sync Python Neural Synthesis SDK
import google.generativeai as genai
import os
import datetime
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

class BioSync:
    """
    Bio-Sync SDK for Python.
    Enables physiological data synthesis and neural analysis.
    """
    
    def __init__(self, api_key=None):
        self.api_key = api_key or os.getenv("GEMINI_API_KEY")
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY is required for Neural Synthesis.")
        
        # Configure Gemini
        genai.configure(api_key=self.api_key)
        self.model = genai.GenerativeModel('gemini-3-flash-preview')

    def analyze_physiological_data(self, biometric_logs):
        """
        Synthesize biometric history to provide biological retrospectives.
        Args:
            biometric_logs (list): List of daily logs e.g. [{"date": "2024-04-01", "sleep": 85, "hrv": 45}]
        """
        prompt = (
            f"As a Bio-Sync Neural Synthesis engine, analyze the following physiological data: {biometric_logs}. "
            "Detect patterns in sleep, HRV, and activity levels. Provide high-density optimization tips "
            "in a technical, clinical, yet encouraging tone. Focus on biological performance."
        )
        
        try:
            response = self.model.generate_content(prompt)
            return {
                "status": "synchronized",
                "analysis": response.text,
                "timestamp": datetime.datetime.now().isoformat()
            }
        except Exception as e:
            return {
                "status": "desynchronized",
                "error": str(e)
            }

if __name__ == "__main__":
    # Example usage for testing
    print("--- BIO-SYNC NEURAL HANDSHAKE ---")
    try:
        agent = BioSync()
        sample_logs = [
            {"date": "2024-04-18", "sleep": 72, "hrv": 38, "steps": 8400},
            {"date": "2024-04-19", "sleep": 81, "hrv": 42, "steps": 9100},
        ]
        result = agent.analyze_physiological_data(sample_logs)
        print(f"Status: {result['status']}")
        print(f"Insights: {result['analysis']}")
    except Exception as e:
        print(f"Neural Link Failed: {e}")
