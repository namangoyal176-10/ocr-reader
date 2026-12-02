import numpy as np
from app.services.preprocessing import apply_preprocessing


def test_preprocessing_pipeline_operations():
    img = np.full((120, 240, 3), 240, dtype=np.uint8)
    img[40:70, 50:190] = 30

    out = apply_preprocessing(
        img,
        {
            "grayscale": True,
            "denoise": True,
            "contrastEnhance": True,
            "adaptiveThreshold": True,
            "sharpen": True,
            "deskew": True,
            "backgroundRemoval": True,
            "upscale": True,
        },
    )
    assert out.shape[0] == 240
    assert out.shape[1] == 480
    assert out.shape[2] == 3
