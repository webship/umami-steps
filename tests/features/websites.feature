Feature: Websites in the web analytics
  As the keeper of a society's website statistics
  I want to add a website, give it its tracking code, rename it and delete it
  So that each of the society's sites is counted under its own name

  Background:
    Given I am signed in to the web analytics as its admin

  Scenario: A website added, renamed, and deleted
    When I add the website "Garden Club" for the domain "garden.example"
    Then the web analytics should list the website "Garden Club"
    And the website "Garden Club" should show its icon
    And the tracking code of the website "Garden Club" should load the tracker
    When I change the name of the website "Garden Club" to "Garden Club News"
    Then the web analytics should list the website "Garden Club News"
    And the web analytics should not list the website "Garden Club"
    When I delete the website "Garden Club News"
    Then the web analytics should not list the website "Garden Club News"
    And the web analytics should make no outside requests

  Scenario: Page views sent to a new website are counted
    When I add the website "Seed Swap" for the domain "seeds.example"
    And I send page views of "/", "/swaps" and "/swaps" to the website "Seed Swap"
    Then the website "Seed Swap" should count 3 views
    And the website "Seed Swap" should count 3 visitors
    And the pages of the website "Seed Swap" should list "/swaps" with 2 visitors
