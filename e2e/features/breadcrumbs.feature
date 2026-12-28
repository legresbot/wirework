Feature: The breadcrumbs — where one is, in a bar across the window, and a crumb that is a choice
  The playground's bar holds the application's name and, behind it, the standard breadcrumbs widget, mounted by the
  host as the menu is. Every page has its line: its title, or the way to it. A crumb can be a choice: press the
  application, pick another one, be there (doc/ADR/0035-breadcrumbs.md).

  Scenario: The bar says on every page where one is
    Given I open the "pagination" page
    Then the breadcrumbs read "Pagination"
    And the breadcrumbs mark "Pagination" as the page that is open
    When I switch to the "infinite-list" page
    Then the breadcrumbs read "Infinite List"
    When I switch to the "ag-grid" page
    Then the breadcrumbs read "AG Grid"
    When I switch to the "settings" page
    Then the breadcrumbs read "Settings"
    When I switch to the "flexlayout" page
    Then the breadcrumbs read "FlexLayout"
    When I switch to the "roles" page
    Then the breadcrumbs read "Roles"
    When I switch to the "editor" page
    Then the breadcrumbs read "Editor"
    When I switch to the "selection" page
    Then the breadcrumbs read "Row selection"
    When I switch to the "ai" page
    Then the breadcrumbs read "AI instructions"
    When I switch to the "builder" page
    Then the breadcrumbs read "Builder"
    And the breadcrumbs mark "Builder" as the page that is open
    When I press the name of the application in the bar
    Then the address is "/demo/pagination"
    And the breadcrumbs read "Pagination"

  Scenario: Every page has one first heading, its title — a screen reader finds the page by it
    Then these addresses have one first heading, the page's title:
      | /demo/pagination                       | Pagination      |
      | /demo/infinite-list                    | Infinite List   |
      | /demo/ag-grid                          | AG Grid         |
      | /demo/settings                         | Settings        |
      | /demo/flexlayout                       | FlexLayout      |
      | /demo/roles                            | Roles           |
      | /demo/editor                           | Editor          |
      | /demo/selection                        | Row selection   |
      | /demo/ai                               | AI instructions |
      | /demo/runs/123456                      | Run             |
      | /demo/applications                     | Applications    |
      | /demo/applications/billing/runs/123456 | Applications    |
      | /builder                               | Builder         |
    # The bar's title is no second one for a page that has written its own.
    When the page has the first heading "What is new" of its own
    Then the only first heading of the page is "What is new"

  Scenario: A run stands behind the page its runs are on, which is one press away
    Given I open the address "/demo/runs/123456"
    Then the breadcrumbs read "Pagination / Run 123456"
    And the breadcrumbs mark "Run 123456" as the page that is open
    When I follow "Pagination" in the breadcrumbs
    Then the "pagination" page is shown
    And the breadcrumbs read "Pagination"
    When I go back in the browser
    Then the address is "/demo/runs/123456"
    And the breadcrumbs read "Pagination / Run 123456"

  Scenario: Another application is chosen in the line, and its runs open
    Given I open the address "/demo/applications/billing/runs/123456"
    Then the breadcrumbs read "Applications / Billing / Runs / Run 123456"
    And the table has 1 row
    When I change the "Application" of the breadcrumbs to "Shop"
    # A run of Billing is none of Shop: the way ends at the runs.
    Then the address is "/demo/applications/shop/runs"
    And the breadcrumbs read "Applications / Shop / Runs"
    And the breadcrumbs mark "Runs" as the page that is open
    And the table has 4 rows
    And the "Application" of the breadcrumbs holds the keyboard's focus
    When I go back in the browser
    Then the address is "/demo/applications/billing/runs/123456"
    And the breadcrumbs read "Applications / Billing / Runs / Run 123456"

  Scenario: The line reads the application's name at once, before the page behind it has its list
    Given I open the address "/demo/applications/billing/runs"
    And the breadcrumbs read "Applications / Billing / Runs"
    When I watch what the "Application" of the breadcrumbs reads
    And I change the "Application" of the breadcrumbs to "Shop"
    Then the address is "/demo/applications/shop/runs"
    And the table has 4 rows
    # Never "shop", the address's word for it, for the moment in which the new page has no list yet.
    And the watched crumb has read "Billing, Shop"

  Scenario: With no application chosen the line offers them, and one that may not be used says so
    Given I open the address "/demo/applications"
    Then the breadcrumbs read "Applications / Select…"
    And the breadcrumbs mark "Applications" as the page that is open
    When I open the "Application" of the breadcrumbs
    Then the breadcrumbs offer "Billing, Checkout, Invoices, Payroll, Shop, Search, Product catalog, Alerts, Deploys, Shared settings"
    And the breadcrumbs offer "Payroll" and nobody may choose it
    And the address is "/demo/applications"
    # A page without a choice has none of the page before it.
    When I press "Escape" with the keyboard
    And I switch to the "settings" page
    Then the breadcrumbs read "Settings"

  Scenario: The keyboard opens the list, finds an application in it and is back on the crumb
    Given I open the address "/demo/applications/billing/runs"
    When I open the "Application" of the breadcrumbs with the keyboard
    And I type "prod" to find it in the breadcrumbs' list
    Then the breadcrumbs offer "Product catalog"
    When I press "Enter" with the keyboard
    Then the address is "/demo/applications/catalog/runs"
    And the "Application" of the breadcrumbs holds the keyboard's focus
    # Tab closes the list, picks nothing and goes on to the next crumb.
    When I open the "Application" of the breadcrumbs with the keyboard
    And I press "Tab" with the keyboard
    Then the list of the breadcrumbs is closed
    And the link "Runs" of the breadcrumbs holds the keyboard's focus
    And the address is "/demo/applications/catalog/runs"

  Scenario: The code of a list comes where a line has a choice — and is asked for again when it did not arrive
    Given the code of the breadcrumbs' list does not arrive
    And I open the "pagination" page
    And the server has had time to answer
    Then the code of the breadcrumbs' list was asked for 0 times
    When I open the address "/demo/applications/billing/runs"
    # Before anybody presses: by then it is there.
    Then the code of the breadcrumbs' list was asked for 1 time
    When I go to the "Application" of the breadcrumbs with the keyboard
    And I press "Enter" with the keyboard
    Then in place of the breadcrumbs' list it says "The list could not be loaded."
    When I press "Tab" with the keyboard
    Then the list of the breadcrumbs is closed
    And the link "Runs" of the breadcrumbs holds the keyboard's focus
    When the code of the breadcrumbs' list arrives again
    And I open the "Application" of the breadcrumbs with the keyboard
    And I type "shop" to find it in the breadcrumbs' list
    And I press "Enter" with the keyboard
    Then the address is "/demo/applications/shop/runs"

  Scenario: While the code of a list is on its way, it says so where the list will be
    Given the code of the breadcrumbs' list is long on its way
    And I open the address "/demo/applications/billing/runs"
    When I go to the "Application" of the breadcrumbs with the keyboard
    And I press "Enter" with the keyboard
    Then in place of the breadcrumbs' list it says "Loading…"
    When the code of the breadcrumbs' list arrives
    Then the breadcrumbs offer "Billing, Checkout, Invoices, Payroll, Shop, Search, Product catalog, Alerts, Deploys, Shared settings"
    When I type "shop" to find it in the breadcrumbs' list
    Then the breadcrumbs offer "Shop"

  Scenario: A crumb pressed with the keyboard that becomes the last one keeps the keyboard
    Given I open the address "/demo/applications/billing/runs/123456"
    When I go to "Runs" in the breadcrumbs with the keyboard
    And I press "Enter" with the keyboard
    Then the address is "/demo/applications/billing/runs"
    And the breadcrumbs mark "Runs" as the page that is open
    And the link "Runs" of the breadcrumbs holds the keyboard's focus
    # Where one is already is no further step: Back leads to the run, not to the same page again.
    When I press "Enter" with the keyboard
    And I go back in the browser
    Then the address is "/demo/applications/billing/runs/123456"

  Scenario: A crumb and an application opened in another tab are the browser's — the page stays where it is
    Given I open the address "/demo/applications/billing/runs/123456"
    When I follow "Runs" in the breadcrumbs for another tab
    Then the other tab shows the address "/demo/applications/billing/runs"
    When I open the "Application" of the breadcrumbs
    And I open "Shop" of the breadcrumbs' list in another tab
    Then the other tab shows the address "/demo/applications/shop/runs"
    And the address is "/demo/applications/billing/runs/123456"
    And the breadcrumbs read "Applications / Billing / Runs / Run 123456"

  Scenario: On a phone the outer crumbs fold, and the choice and where one is stay
    Given I open the address "/demo/applications/billing/runs/123456"
    Then the breadcrumbs fold nothing
    When the browser window is 320 pixels wide
    Then the breadcrumbs fold "Applications"
    And the breadcrumbs read "Billing / Runs / Run 123456"
    And the bar is as wide as the window
    When I change the "Application" of the breadcrumbs to "Shop"
    Then the address is "/demo/applications/shop/runs"
    And the breadcrumbs fold nothing
    When I go back in the browser
    And I follow "Applications" behind the button that folds "Applications"
    Then the address is "/demo/applications"
    And the breadcrumbs read "Applications / Select…"

  Scenario: With a finger the house at the start of the bar is as large to press as a crumb
    Given I open the address "/demo/applications/billing/runs/123456"
    When the browser window is 390 pixels wide
    And the window is used with a finger
    Then the house in the bar takes a press as high as the crumb "Applications", 40 pixels each way

  Scenario: The keyboard goes through the folded crumbs, and on to the one that is followed
    Given I open the address "/demo/applications/billing/runs/123456"
    When the browser window is 320 pixels wide
    And I open the button that folds "Applications" with the keyboard
    And I press "Escape" with the keyboard
    Then the button that folds "Applications" holds the keyboard's focus
    When I open the button that folds "Applications" with the keyboard
    And I press "Enter" with the keyboard
    Then the address is "/demo/applications"
    # Nothing is folded there, so the button is gone: the keyboard is on the crumb itself.
    And the breadcrumbs fold nothing
    And the link "Applications" of the breadcrumbs holds the keyboard's focus

  Scenario: The bar stays in view while the page scrolls
    Given I open the "pagination" page
    Then the bar stands at the top of the window, and nothing lies over it
    When I scroll the page down 600 pixels
    Then the bar stands at the top of the window, and nothing lies over it

  Scenario: On a phone the bar stays across the window, also where a page is wider than it and a finger moves it aside
    Given the window is a phone's, 390 pixels wide
    And I open the "pagination" page
    And the page is 700 pixels wide
    When a finger moves the page to its right end
    Then the bar lies across the whole window
    When a finger moves the page down
    Then the bar lies across the whole window

  Scenario: What lies highest in a page still passes under the bar
    # A list counts its rows in a line that lies over everything in the table; short enough, it scrolls up to the bar.
    Given I open the "infinite-list" page
    And I edit the state JSON setting "viewModels.widgets.infinite-list.table.default.heightMode" to "fixed"
    And I edit the state JSON setting "viewModels.widgets.infinite-list.table.default.height" to 200
    When I scroll the page until the infinite table's count is where the bar is
    Then the bar stands at the top of the window, and nothing lies over it

  Scenario: What the keyboard goes to comes into view under the bar, not behind it
    Given I open the "pagination" page
    And the table has 5 rows
    When the table's link in row 2 is behind the bar and the keyboard's next stop
    And I press "Tab" with the keyboard
    Then the table's link in row 2 holds the keyboard's focus, in view under the bar

  Scenario: A dialog lies over the bar as over the page
    Given I open the address "/demo/runs/123456"
    And the server has had time to answer
    When I click the button "Retry"
    Then the dialog "Retry run" is open
    And the dialog lies over the bar
    When I click the button "Cancel" in the dialog
    Then the dialog "Retry run" is closed
    And the bar stands at the top of the window, and nothing lies over it

  Scenario: The palette offers the breadcrumbs like any widget
    Given I open the "builder" page
    When I search the palette for "antd-breadcrumbs"
    Then the palette shows 1 widget preview
    And the preview of "antd-breadcrumbs" reads "Applications"

  Scenario: Breadcrumbs added in the builder are a widget of the page
    Given I open the "builder" page
    When I choose the "antd-breadcrumbs" widget
    And I add the widget
    Then the page has 1 cell
    And the page's breadcrumbs read "Home / Here"
    # The bar is the application's: it says where one is, as before.
    And the breadcrumbs read "Builder"
