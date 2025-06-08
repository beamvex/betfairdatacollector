-- Grant necessary permissions to bfdatacollector user
GRANT ALL PRIVILEGES ON TABLE races TO bfdatacollector;
GRANT ALL PRIVILEGES ON TABLE race_data TO bfdatacollector;
GRANT USAGE, SELECT ON SEQUENCE races_race_id_seq TO bfdatacollector;
GRANT USAGE, SELECT ON SEQUENCE race_data_data_id_seq TO bfdatacollector;
