@must-fail
Feature: Assertions that must fail on the demo app
  Each scenario asserts something that is not true of the demo app: its last step must fail with the message its
  description announces, and a hint. tests/check-must-fail.js runs them; what a scenario makes is removed at its end.

  Scenario: No token before signing in
    Fails with: The web analytics keeps no sign-in token.
    Given I am on "/login"
    Then the web analytics' sign-in should be kept safe for its scheme

  Scenario: Still signed in
    Fails with: The web analytics still has a signed-in browser
    Given I am signed in to the web analytics as its admin
    Then I should be signed out of the web analytics

  Scenario: A user the scenario did not make
    Fails with: The scenario has made no user "nobody-here", so its password is not known.
    Given I am signed in to the web analytics as "nobody-here"

  Scenario: The admin may add websites
    Fails with: The web analytics offers "Add website"
    Given I am signed in to the web analytics as its admin
    Then the web analytics should not offer "Add website"

  Scenario: Another role
    Fails with: The web analytics does not list the user "admin" as "View only"
    Given I am signed in to the web analytics as its admin
    Then the web analytics should list the user "admin" as "View only"

  Scenario: A website nobody added
    Fails with: The web analytics does not list the website "A site nobody added"
    Given I am signed in to the web analytics as its admin
    Then the web analytics should list the website "A site nobody added"

  Scenario: Another count
    Fails with: The website "Allotment Society" counts
    Given I am signed in to the web analytics as its admin
    Then the website "Allotment Society" should count 900 views

  Scenario: A page nobody read
    Fails with: The pages of "Allotment Society" do not list "/a-page-nobody-read" with 1 visitors
    Given I am signed in to the web analytics as its admin
    Then the pages of the website "Allotment Society" should list "/a-page-nobody-read" with 1 visitor

  Scenario: A referrer nobody came from
    Fails with: The referrers of "Allotment Society" do not list "nowhere.example"
    Given I am signed in to the web analytics as its admin
    Then the referrers of the website "Allotment Society" should list "nowhere.example"

  Scenario: A broken icon
    Fails with: The icon of "Allotment Society" is a broken image
    Given I am signed in to the web analytics as its admin
    And the URL "**/favicon-32x32.png" returns status 404 with body "gone"
    Then the website "Allotment Society" should show its icon

  Scenario: An outside request
    Fails with: The browser asked for an address outside the web analytics
    Given the URL "http://outside.invalid/**" returns status 200 with body "made up"
    And I am on "http://outside.invalid/page"
    Then the web analytics should make no outside requests

  @unreachable
  Scenario: An app that does not answer
    Fails with: The web analytics did not answer at http://127.0.0.1:9
    Then the website "Allotment Society" should count 9 views

  @wrong-password
  Scenario: A wrong password
    Fails with: The web analytics did not sign "admin" in
    Given I am signed in to the web analytics as its admin
