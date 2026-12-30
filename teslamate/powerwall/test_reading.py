import unittest
from reading import reading


class Reading(unittest.TestCase):
    def test_level_and_power_become_what_homeboard_keeps(self):
        self.assertEqual(reading(82.4, {'site': -800, 'solar': 4200.7, 'battery': -1500, 'load': 1900}),
                         {'battery': 82.4, 'batteryW': -1500, 'solarW': 4200.7, 'homeW': 1900, 'gridW': -800})

    def test_no_level_means_nothing_is_sent(self):
        for level in (None, 'x', float('nan')):
            self.assertIsNone(reading(level, {'solar': 1}))

    def test_missing_power_is_left_out_not_zero(self):
        self.assertEqual(reading(50, None), {'battery': 50})
        self.assertEqual(reading(50, {'solar': None, 'load': 0}), {'battery': 50, 'homeW': 0})

    def test_level_is_kept_within_0_and_100(self):
        self.assertEqual(reading(100.3, None), {'battery': 100})


if __name__ == '__main__':
    unittest.main()
