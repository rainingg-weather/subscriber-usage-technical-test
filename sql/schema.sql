-- Schema definition for Q3: Subscriber & Usage SQL
-- Tested with SQLite.

DROP TABLE IF EXISTS usage;
DROP TABLE IF EXISTS subscribers;

CREATE TABLE subscribers (
    id VARCHAR(20) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    plan VARCHAR(30) NOT NULL,
    activation_date DATE NOT NULL
);

CREATE TABLE usage (
    subscriberId VARCHAR(20) NOT NULL,
    callMinutes INTEGER NOT NULL CHECK (callMinutes >= 0),
    smsCount INTEGER NOT NULL CHECK (smsCount >= 0),
    dataUsageMB INTEGER NOT NULL CHECK (dataUsageMB >= 0),
    timestamp TIMESTAMP NOT NULL,
    FOREIGN KEY (subscriberId) REFERENCES subscribers(id)
);

CREATE INDEX idx_usage_subscriber_id ON usage(subscriberId);
