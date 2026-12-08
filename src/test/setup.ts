// Pin the time zone so day-boundary and DST tests behave the same on every
// machine. New York has both a spring-forward and a fall-back change.
process.env.TZ = 'America/New_York'
