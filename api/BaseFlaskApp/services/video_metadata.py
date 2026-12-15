"""Prepare playback metadata and previews for video attachments."""
import json
import math
import os
import subprocess
import tempfile

from flask import current_app

from .audio_conversion import _binary


VIDEO_PLAYBACK_SUFFIX = ".playback.mp4"
_VIDEO_INPUT_FORMATS = "mov,matroska,ogg"


def _run(command, timeout):
    try:
        return subprocess.run(
            command, capture_output=True, timeout=timeout, check=True,
        ).stdout
    except (OSError, subprocess.SubprocessError) as error:
        current_app.logger.warning("Video preparation failed: %s", error)
        return None


def _write_derivative(path, args, timeout):
    fd, temporary = tempfile.mkstemp(dir=os.path.dirname(path), suffix=os.path.splitext(path)[1])
    os.close(fd)
    try:
        if _run([*args, temporary], timeout) is None or not os.path.getsize(temporary):
            return False
        os.replace(temporary, path)
        return True
    finally:
        if os.path.exists(temporary):
            os.remove(temporary)


def prepare_video(source, poster):
    """Return metadata for usable derivatives. Keep the original for download."""
    ffprobe = _binary("ffprobe", "FFPROBE_BINARY")
    ffmpeg = _binary("ffmpeg", "FFMPEG_BINARY")
    if not ffprobe:
        return {}
    result = _run([
        ffprobe, "-v", "error", "-protocol_whitelist", "file", "-format_whitelist", _VIDEO_INPUT_FORMATS, "-show_entries",
        "stream=codec_type,codec_name,pix_fmt:stream_disposition=attached_pic:format=duration",
        "-of", "json", source,
    ], 5)
    if result is None:
        raise ValueError("invalid_video")
    info = json.loads(result)
    streams = info.get("streams", [])
    video = next((stream for stream in streams if stream.get("codec_type") == "video"
                  and not stream.get("disposition", {}).get("attached_pic")), None)
    if video is None:
        raise ValueError("invalid_video")
    try:
        duration = float(info.get("format", {}).get("duration"))
    except (TypeError, ValueError):
        duration = 0
    meta = {"durationSeconds": duration} if math.isfinite(duration) and duration > 0 else {}
    if not ffmpeg:
        return meta

    ffmpeg_input = [ffmpeg, "-nostdin", "-v", "error", "-y",
                    "-protocol_whitelist", "file", "-format_whitelist", _VIDEO_INPUT_FORMATS, "-i", source]
    if _write_derivative(poster, [
        *ffmpeg_input, "-map", "0:V:0", "-frames:v", "1",
        "-vf", "scale=480:480:force_original_aspect_ratio=decrease", "-threads", "1",
    ], 6):
        meta["videoPoster"] = True

    compatible = video.get("codec_name") == "h264" and video.get("pix_fmt") in ("yuv420p", "yuvj420p")
    compatible_audio = all(stream.get("codec_name") == "aac" for stream in streams
                           if stream.get("codec_type") == "audio")
    video_options = ["-c:v", "copy"] if compatible else [
        "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        "-vf", "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        "-threads", "2",
    ]
    audio_options = ["-c:a", "copy"] if compatible_audio else ["-c:a", "aac"]
    if _write_derivative(source + VIDEO_PLAYBACK_SUFFIX, [
        *ffmpeg_input, "-map", "0:V:0", "-map", "0:a:0?", *video_options, *audio_options,
        "-movflags", "+faststart",
    ], 35):
        meta["videoPlayback"] = True
    return meta
