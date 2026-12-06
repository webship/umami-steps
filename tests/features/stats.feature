@demo
Feature: The demo website's statistics
  As the keeper of a society's website statistics
  I want to read how many people visited, which pages they read and where they came from
  So that the committee knows what the site is used for

  Background:
    Given I am signed in to the web analytics as its admin

  Scenario: The overview of the demo website
    Then the website "Allotment Society" should show its icon
    And the website "Allotment Society" should count at least 9 views
    And the pages of the website "Allotment Society" should list "/events/spring-meeting" with 1 visitor
    And the referrers of the website "Allotment Society" should list "search.example"
    And the referrers of the website "Allotment Society" should list "news.example"

  Scenario: The overview filtered by a page
    When I filter the stats of the website "Allotment Society" by the path "/plots"
    Then the pages of the website "Allotment Society" should list "/plots" with 2 visitors
    And the web analytics should make no outside requests
