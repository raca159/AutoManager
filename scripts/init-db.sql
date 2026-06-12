CREATE EXTENSION IF NOT EXISTS vector;

-- Create test database for CI/local
CREATE DATABASE ticket_planner_test WITH TEMPLATE ticket_planner;
