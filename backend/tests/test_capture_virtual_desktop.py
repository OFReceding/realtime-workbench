from services.capture._screen_capture_worker import _region_for_monitor


def test_monitor_region_still_targets_primary_monitor_for_legacy_modes():
    primary = {"left": 100, "top": 20, "width": 1920, "height": 1080}
    assert _region_for_monitor(primary, "full") == primary
    assert _region_for_monitor(primary, "right_half") == {
        "left": 1060,
        "top": 20,
        "width": 960,
        "height": 1080,
    }
