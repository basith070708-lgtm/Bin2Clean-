import os
from typing import Any, Dict, Optional

WASTE_CATEGORIES = [
    "Plastic",
    "Paper",
    "Metal",
    "Glass",
    "Organic Waste",
    "General Waste",
]


def classify_with_demo_heuristic(filename: str, image_bytes: bytes) -> Dict[str, Any]:
    """
    Clearly labeled Demo Heuristic Classifier for offline evaluation when no trained
    TensorFlow (.h5) or PyTorch (.pt) model or Gemini API key is configured.
    Never presented as real ML inference.
    """
    lower = filename.lower()
    if "plastic" in lower or "pet" in lower or "bottle" in lower:
        cat = "Plastic"
    elif "organic" in lower or "leaf" in lower or "compost" in lower:
        cat = "Organic Waste"
    elif "metal" in lower or "can" in lower:
        cat = "Metal"
    elif "glass" in lower or "jar" in lower:
        cat = "Glass"
    elif "paper" in lower or "cardboard" in lower:
        cat = "Paper"
    else:
        step = max(1, len(image_bytes) // 64)
        checksum = sum(image_bytes[::step])
        cat = WASTE_CATEGORIES[checksum % len(WASTE_CATEGORIES)]

    return {
        "category": cat,
        "confidence": None,
        "mode": "demo_heuristic",
        "mode_label": "Demo Heuristic Classifier (Simulated Fallback — Not Trained ML)",
        "reasoning": f"Deterministic heuristic bucketed submission into {cat}. Integrate TensorFlow/PyTorch weights for real CV inference.",
    }


def classify_waste_image(
    filename: str,
    image_bytes: bytes,
    model_path: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Entry point for waste image classification.
    Supports plugging in a local TensorFlow/PyTorch model or falling back to
    the clearly labeled demo heuristic classifier.
    """
    if model_path and os.path.exists(model_path):
        # Integration hook for TensorFlow / PyTorch model inference:
        # model = tf.keras.models.load_model(model_path) or torch.jit.load(model_path)
        raise NotImplementedError("Custom model weights detected; wire tensor preprocessing in waste_classifier.py.")

    return classify_with_demo_heuristic(filename, image_bytes)
